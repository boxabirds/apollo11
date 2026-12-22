import type {CabinJob,CabinMode} from './cabinJob.ts'
import type {PilotWalk} from './crewWalk.ts'
import type {Snags} from './cableSnags.ts'
import type {Mobility} from './mobility.ts'
import type {BootContact} from './bootSoil.ts'
import type {LifeSupport} from './lifeSupport.ts'
import type {Stride} from './steps.ts'
import type {LandingImpact} from './landing.ts'
import type {Encounter} from "./rendezvous.ts"
import {port,smRcs,lmRcs} from './docking.ts'
import { reactants } from './power.ts'
import { padOrbit, type Orbit } from './dynamics.ts'
import { recoveryState } from './flotation.ts'
import { initShield } from './entry.ts'
import { stack } from './saturn.ts'
import { SPS, type VectorState } from './transfer.ts'
import type { Burn } from './guidance.ts'
import type { Turn } from './entryTurn.ts'
import type radio from '../data/radio.json'
import type archive from '../data/archive.json'
import type {RadioDelivery} from '../sound/missionVoices.ts'

// A call that exists only as a tape has an archive entry and no scripted line.
export type Line = keyof typeof radio | Exclude<keyof typeof archive,keyof typeof radio>
// Some tapes and scripted lines share an id but describe different moments.
// Such an entry is heard only with the kind of voice it was made for.
export type RadioEntry={only?:'tape'|'script',time:number,line:Line,delivered?:RadioDelivery[]}
export type Difficulty = 'easy' | 'medium' | 'hard'
export const phases = {
  arm: 'Crew ingress', hatch: 'Cabin checks', ready: 'Launch readiness',
  count:'Final count', sic:'First stage', sii:'Second stage', sivb:'Third stage',
  park:'Earth parking orbit', tli:'Translunar injection', separate:'CSM separation',
  transpose:'Transposition & docking', extract:'Lunar module extraction', outward:'Translunar coast',
  loi:'Lunar approach', capture:'Lunar orbit insertion', orbit:'Lunar orbit',
  undock:'Eagle separation', doi:'Descent orbit insertion', low:'Low lunar orbit', pdi:'Powered descent',
  brake:'Braking phase', approach:'Landing approach', final:'Final descent', landed:'Tranquility Base',
  eva:'Lunar EVA', return:'Ascent checks', rise:'Lunar ascent', rendezvous:'Orbital rendezvous',
  dock:'Dock with Eagle', link:'Crew transfer', tei:'Lunar departure', depart:'Trans-Earth injection',
  inward:'Trans-Earth coast', service:'Service module separation', orient:'Entry attitude',
  entry:'Atmospheric entry', drogue:'Drogue descent', mains:'Main parachutes', splash:'Splashdown', complete:'Mission complete'
} as const
export type Phase = keyof typeof phases
export const sequence = Object.keys(phases) as Phase[]
export const chapters = [
  ['arm','Crew ingress','LC-39A','Cross the access arm, board Columbia and check in.'],
  ['ready','Saturn V launch','KSC','Fly the stack from the pad to Earth parking orbit.'],
  ['park','Earth orbit','S-IVB','Restart the third stage for translunar injection.'],
  ['separate','Dock & extract','CSM','Turn Columbia around and extract Eagle.'],
  ['loi','Lunar orbit','CSM + LM','Capture into lunar orbit and prepare the lander.'],
  ['pdi','Powered descent','LM-5','Brake from orbital velocity over the Sea of Tranquility.'],
  ['final','Moon landing','LM-5','Take over 175 metres up with boulders ahead. Fly on to clear ground, as Apollo 11 did.'],
  ['landed','Moonwalk','EVA','Plant your flag, collect samples and deploy the reflector.'],
  ['return','Lunar ascent','LM-5','Launch from Tranquility Base and rendezvous.'],
  ['tei','Return to Earth','CSM','Leave lunar orbit for the Pacific recovery zone.'],
  ['service','Entry','CM-107','Orient the heat shield, manage lift and deploy the chutes.']
] as const
export function chapterIndex(phase:Phase) {
  const i=sequence.indexOf(phase)
  return chapters.reduce((a,c,j)=>sequence.indexOf(c[0])<=i?j:a,0)
}
export const between = (phase:Phase, from:Phase, to:Phase) =>
  sequence.indexOf(phase)>=sequence.indexOf(from)&&sequence.indexOf(phase)<=sequence.indexOf(to)
export const isMoon = (phase:Phase) => between(phase,'loi','depart')
export const isDock = (phase:Phase) => phase==='transpose'||phase==='dock'
export const isEVA = (phase:Phase) => phase==='eva'
export const isChute = (phase:Phase) => phase==='drogue'||phase==='mains'
export const isCoast = (phase:Phase) => ['park','separate','extract','outward','orbit','low','rendezvous','inward'].includes(phase)
export const isDescent = (phase:Phase) => between(phase,'brake','final')
export const flying = (phase:Phase) => !['hatch','ready','separate','extract','loi','undock','pdi','landed','return','link','tei','service','complete'].includes(phase)
export interface Input { x:number, y:number, z:number, jump:boolean, yaw:number, run?:boolean, turn?:number }
export const neutral = ():Input=>({ x:0,y:0,z:0,jump:false,yaw:0 })

import type {Scour} from './scour.ts'
import type {Soil} from './regolith.ts'
import type {Errand} from './errands.ts'
export interface Print {impression?:number;x:number,z:number,yaw:number,foot:number,time:number,impact:number,crew:number,contact?:BootContact}
export function surfaceCrew(){
  return {
    pilotWalk:undefined as PilotWalk|undefined,pilotJumps:0,pilotMetres:0,
    feet:null as Stride|null,partnerFeet:null as Stride|null,support:null as LifeSupport|null,
    x:5.4,z:0,h:0,dx:0,dz:0,dy:0,heading:0,turnSpeed:0,step:0,ladder:0,oxygen:1,flag:false,
    flagX:0,flagZ:0,flagT:0,flagYaw:0,partnerX:1.7,partnerZ:4.7,partnerStep:0,partnerAngle:0,partnerSpeed:0,partnerTurn:0,move:false,
    jumpHeld:false,jumpDelay:0,landedAgo:100,jumps:0,firstPrint:false,exitTime:0,pilotAt:-1,printAt:-1,prints:[] as Print[],soil:null as Soil|null,
    done:0,sweepSpeed:0,ladderVersion:2,pocketVersion:1,stationVersion:2,inspectionVersion:1,flagVersion:1,unloadVersion:2,knockedAt:-1,foilTime:0,work:0,workAt:0,boxClosedAt:-1,sample:false,core:false,laser:false,sampleMass:0,bulkMass:0,legacyTransfer:false,seismic:false,seismicAge:0,
    trueClock:false,lag:0,sideStep:0,pilotRest:0,leadRest:0,pilotIdle:0,outings:0,sampled:false,
    errand:undefined as Errand|undefined,partnerJump:undefined as {h:number,dy:number,delay:number,ago:number,speed:number}|undefined,staging:false,stanceX:0,stanceZ:0,stanceAngle:0,reflectorYaw:0,laserSlope:0,carryTime:0,
    // Seconds the pilot has been held up by the commander, and the point
    // on the instrument route, if any, being walked to around them.
    pilotWait:0,carryRejoin:0,
    // The player asked the crew to line up the reflector.
    crewAligns:false,
    // Seconds the pilot has stood waiting with something in his hand (flight/holding.ts).
    holdRest:0,
    // The pilot's turn with the data camera in the bulk sample: 0 not
    // taken, 1 in his right glove, 2 on his chest. During the inspection
    // dataCamera derives possession from the current pass instead.
    pilotCamera:0,
    // True when the pilot waited for the commander before coming down.
    // An earlier save can already have him on the ladder or at its foot.
    joined:false,
    // Starts with the opening of the SEQ bay. A save partway through
    // the earlier unloading sequence keeps the original crew positions.
    mobility:undefined as Mobility|undefined,
    survey:false,
    // Seconds into the unveiling of the plaque (flight/plaque.ts).
    plaqueAt:0,
    // Seconds into setting up the television camera (flight/tvDeploy.ts).
    tvAt:0,
    windAt:undefined as number|undefined,
    // The run to Little West crater: its stage, time spent on the pictures
    // and the furthest point reached on the recorded clock.
    // Elapsed pilot time at box 1004 during the Little West excursion.
    // Present on new closeouts after the pilot has rolled up the foil.
    filmAt:undefined as number|undefined,
    // New walks carry the two TV cable interruptions across every save.
    wire:undefined as Snags|undefined,
    boxPrep:undefined as number|undefined,
    // Seconds on the return for the ALSCC and while stopping for 5962.
    // Absent on earlier saves after the experiments.
    gold:undefined as {lift:number,frame:number,lower:number}|undefined,
    trip:0,tripAt:0,tripTime:0
  }
}
export const hatchDistance=15.84
export function freshGame(level:Difficulty,flag:string) {
  return {
    phase:'arm' as Phase, level, flag, start:'arm' as Phase, time:-9300, age:0, running:false, hold:false,
    power:reactants(), failure:'', notice:'', order:false, approvedAt:0,
    // Who ends this burn or starts this launch, the planned instant once it is off plan, and the launch switches set.
    ...{} as {cabinMode?:CabinMode,cabin?:CabinJob},
    hands:'' as ''|'player'|'crew', moment:0, armed:0, turn:null as Turn|null, signal:true, flags:[] as string[],
    log:[] as RadioEntry[], target:0, lastFixedOrbit:0, orbit:padOrbit() as Orbit, path:null as VectorState|null,
    transferOrigin:null as {time:number,path:VectorState,mass?:number,sps?:number,smRcs?:number}|null,departureAngle:0,
    burn:null as Burn|null,burnMass:0, leg:0, mcc:0, sps:SPS.load as number, rcs:lmRcs, smRcs,
    telemetry:{...stack(-30,101325), pitch:90,q:0,mach:0,g:1,drag:0},
    trim:0, trimTarget:0, manualInjection:false, armPosition:0, armSpeed:0, armSettle:-1, walk:false, hatch:false, tower:false, gear:false, shield:false,
    encounter:null as Encounter|null,docking:port(true), descent:{ gravityModel:2,scour:null as Scour|null,braking:null as null|{pitch:number[],power:number[]},impact:null as LandingImpact|null,probe:false,circularizePitch:152.2908683,doiPitch:194.2395332,launchTheta:0,x:-485800,z:0,dz:0,vx:0,h:15300,tilt:0,roll:0,throttle:0,rod:-3,manual:false,
      pilot:false,sinkFor:0,stickPitch:0,stickRoll:0,lever:0,aimX:0,aimZ:0,slope:0, floor:0, tiltTarget:0,rollTarget:0, powerTarget:0,
      // x, z and the aim are metres in the site frame (terrain.ts). vx and dz are ground speeds west and north.
      // yaw is degrees left of the westward track. siteFrame marks saves made after the frame was turned.
      // speedX and speedZ are the ground speeds held in rate of descent, site frame, m/s.
      // click is the wait before a held stick redesignates again, s.
      yaw:0,siteFrame:1,speedX:0,speedZ:0,click:0 },
    astronaut:surfaceCrew(),
    heat:initShield(),sea:recoveryState(),entryAt:0,flown:0,
    stats:{maxQ:0, g:0, speed:0, fuel:0, landingV:0, landingH:0, range:0, touchdown:0, walked:0,
      dockRate:0,waterAt:0,splash:0, maxHeat:0, highest:0}
  }
}
export type State = ReturnType<typeof freshGame>
