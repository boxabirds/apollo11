import {job} from './jobs.ts'
import {plaqueSeconds} from './firstMinutes.ts'
import {clamp,mix} from './math.ts'
import type {State} from './state.ts'

// The times of the television camera's setting up (tvDeploy.ts has the
// record and the places). Kept apart so that the mission clock can use
// them (operations.ts), as ceremonyTimes.ts is for the flag.
const met=(h:number,m:number,s:number)=>h*3600+m*60+s
// Straight after the plaque, while the job still waits there (plaque.ts):
// "Ready for the camera?" (109:53:40).
export const tvHold=4.21
/** Seconds of the scene, and when each part of it happens. */
export const tv={
  reach:[0,.9] as const, // to the tripod in its clips
  out:[.9,2.4] as const, // out of the bay, upright in front of him
  turn:[2.4,3.6] as const, // round to face the way he will take it
  legs:[3.6,5.6] as const, // the three legs swing down
  place:[5.6,7.6] as const, // a few steps out, down on the soil at 7.2
  cable:7.6, // "Would you pull out some of my cable for me, Buzz?"
  toCamera:[8.6,12] as const,
  pins:[12,13.2] as const, // the two locking pins
  lift:[13.2,14.2] as const, // off the support: in his hands from 13.4
  over:[14.2,15.6] as const, // turned right way up
  toTripod:[15.6,18.4] as const,
  mount:[18.4,19.6] as const, // on the tripod head at 19.4
  temperature:[19.6,20.6] as const, // a look at the temperature label
  pickUp:[20.6,21.8] as const,
  carry:[21.8,53] as const, // out to the end of the cable
  crater:[34.6,36.6] as const, // a stop at a small, fresh crater
  around:[53,56] as const, // round to the left, away from the Sun
  down:[56,57.2] as const, // set down
  look:[57.2,59.6] as const, // "sit like that and walk around it"
  aim:[59.6,64.6] as const, // to the right, then back left 4 or 5 degrees
  pan:[64.6,76.6] as const, // straight west, then straight south
  final:[76.6,80] as const, // left 5 degrees, back right half as much
  back:[82,113] as const // walks back to the bay
}
/** The commander's right hand leaves the mast, lowers his gold visor and comes back, as he walks
 * into the sunlight (109:55:39 to 109:55:44). An estimate: the record has no time for it (visor.ts). */
export const visorTimes={reach:[21.8,23.2] as const,lower:[23.25,24] as const,back:[24.05,25.5] as const}
export const tvSeconds=tv.back[1]
/** When the camera leaves the support and when it sits on the tripod head. */
export const offBay=13.4,onHead=19.4,setDown=56.8
/** The pilot: to the cable, pulling it out until it is all out, then back. */
// He sets off for the bay as the commander turns away from it with the tripod.
export const pilotTv={walk:[6,12] as const,pull:[12,61.9] as const,back:[64.6,70.6] as const}

// Mission clock through the scene. Lunar Surface Journal unless noted.
const clock:readonly (readonly [number,number])[]=[
  [0,met(109,53,50)], // the plaque scene's last second (plaque.ts)
  [tv.cable,met(109,54,40)], // "Would you pull out some of my (TV) cable for me, Buzz?"
  [pilotTv.walk[1],met(109,55,2)], // Houston sees Buzz's hand pulling cable
  [(tv.over[0]+tv.over[1])/2,met(109,55,19)], // Parkes inverter switched, 109:55:19 to 109:55:25
  [tv.temperature[1]-.5,met(109,55,25)], // "Temperature of the camera is showing cold."
  [tv.carry[0],met(109,55,30)],
  [tv.crater[0],met(109,56,51)], // "Something interesting in the bottom of this little crater"
  [48.6,met(109,57,30)], // "How far would you say I am, Buzz?"
  [tv.around[0],met(109,57,42)], // "Okay." and he turns round
  [tv.down[0],met(109,57,55)],
  [tv.look[0],met(109,58,2)], // "...sit like that and walk around it."
  [tv.aim[0]+.4,met(109,58,15)], // "aim it a little bit more to the right"
  [62.8,met(109,58,40)], // "bring it back left about 4 or 5 degrees"
  [tv.pan[0],met(109,59,5)], // "I'll get a couple of panoramas with it here."
  [67.6,met(110,0,29)], // "this one is right down-Sun, straight west"
  [72.6,met(110,1,42)], // "This is straight south."
  [tv.final[0],met(110,2,22)], // "How's that for a final..."
  [tv.final[1],met(110,2,53)], // "Okay. That looks good there, Neil."
  // The walk back, at the pace he walks: the clock never runs slower than
  // real time on the surface (mission.ts).
  [tvSeconds,met(110,2,53)+tvSeconds-tv.final[1]]
]
export const tvStart=clock[0][1],tvEnd=clock.at(-1)![1]
export function tvClock(u:number){
  for(let i=1;i<clock.length;i++)if(u<=clock[i][0])
    return mix(clock[i-1][1],clock[i][1],clamp((u-clock[i-1][0])/(clock[i][0]-clock[i-1][0])))
  return tvEnd
}

type Crew=Pick<State['astronaut'],'work'|'workAt'|'staging'|'done'|'tvAt'>&{plaqueAt?:number,windAt?:number}
/** Seconds into the scene: none before it, all of it after it. Saves from
 * before the scene existed have no clock and start it at the hold. */
export function tvTime(a:Crew){
  if(a.done>=job.station)return tvSeconds
  if(a.work!==job.station||a.staging||a.workAt<tvHold-1e-9)return 0
  if(a.workAt>tvHold+1e-9&&!a.windAt)return tvSeconds
  return clamp(a.tvAt??0,0,tvSeconds)
}
export const deployingTv=(a:Crew)=>a.work===job.station&&!a.staging&&(Math.abs(a.workAt-tvHold)<1e-9||!!a.windAt)&&(a.plaqueAt??plaqueSeconds)>=plaqueSeconds&&tvTime(a)<tvSeconds
/** The scene was played in this game, rather than left behind by an older save. */
export const tvPlayed=(a:Crew)=>(a.tvAt??0)>=tvSeconds
/** Where the camera is: on its support in the bay, in the commander's
 * hands, or on the tripod; and where the tripod is. Exactly one of each. */
export function tvStage(a:Crew){
  const u=tvTime(a)
  const camera=u<offBay?'bay' as const:u<onHead?'hand' as const:'tripod' as const
  const tripod=u<tv.out[0]+.2?'stowed' as const:u<tv.place[0]+1.6||u>=tv.pickUp[0]+.6&&u<setDown?'hand' as const:'ground' as const
  return {u,camera,tripod,carried:camera==='hand'||camera==='tripod'&&tripod==='hand'}
}

