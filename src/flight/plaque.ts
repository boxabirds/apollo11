import {blanketsOff,plaqueSeconds} from './firstMinutes.ts'
import {job} from './jobs.ts'
import {walkPath,type Station} from './operations.ts'
import {footSite,facingEagle} from './firstStep.ts'
import {mix,smooth} from './math.ts'
import type {State} from './state.ts'

// The unveiling of the plaque (Lunar Surface Journal 109:52:24 "Neil is
// now unveiling the plaque"; 109:52:40 the commander reads it; 109:53:40
// "Ready for the camera?"). The cover was "a curved, hinged metal cover"
// (note after 109:52:27; S69-39193), and AS11-40-5900 shows it lying on
// the soil left of the ladder afterwards. Here the commander leaves the
// equipment bay once the pilot is down, steps up onto the front footpad,
// holds the ladder rail with his left glove, swings the cover open with
// his right, lifts it off and lets it fall, and reads the plaque. Then he
// steps down and goes back to the bay. The record does not say how he
// stood or which hand he used: those, the path and every second here are
// ours. The equipment job waits for it at 4.21 s, as it waits for the
// pilot on the ladder.
export {plaqueSeconds}
/** Seconds of the scene. */
export const plaque={
  walk:[0,4.2] as const, // from the bay to the foot of the ladder
  up:[4.2,5.4] as const, // onto the pad, right boot first
  reach:[5.4,6.4] as const,
  open:[6.4,8] as const,
  drop:8.6, // lets go of it
  read:[9.8,23] as const,
  down:[23.4,24.7] as const,
  back:[24.7,plaqueSeconds] as const
}
const met=(h:number,m:number,s:number)=>h*3600+m*60+s
/** Mission clock across the scene, from the removal of the MESA blankets. */
const clock=[[0,blanketsOff],[plaque.open[0],met(109,52,19)],[10,met(109,52,57)],[plaque.read[1]+.5,met(109,53,40)],[plaqueSeconds,met(109,53,50)]] as const
export const afterPlaque=met(109,53,50)
// On old saves the pilot descended during the blanket operation. Keep
// the earlier start time until the two routes meet at the unveiling.
export function plaqueClock(t:number,joined=true){
  for(let i=1;i<clock.length;i++)if(t<=clock[i][0])
    return mix(!joined&&i===1?met(109,43,16):clock[i-1][1],clock[i][1],smooth(clock[i-1][0],clock[i][0],t))
  return afterPlaque
}
type Crew=State['astronaut']
/** Seconds into the scene, or the whole of it once it is over. Saves from
 * before it have no clock, and have it behind them. */
export const plaqueTime=(a:Crew)=>a.plaqueAt??plaqueSeconds
export const unveiling=(a:Crew)=>a.work===job.station&&!a.staging&&Math.abs(a.workAt-4.21)<1e-9&&(a.plaqueAt??0)>0&&plaqueTime(a)<=plaqueSeconds
/** Has the cover come off, for drawing it. */
export const uncovered=(a:Crew)=>a.done>=job.station||plaqueTime(a)>=plaque.open[0]||a.work===job.station&&a.workAt>4.2101
// The foot of the ladder, facing Eagle, as at the first step. Round the
// pilot, who waits where he came off the ladder (mesa.ts buddyReturn).
const round=[{x:4.553,z:2.723},{x:4.219,z:.857}]
/** Where the commander walks and faces, from where the job had him. */
export function plaqueSpot(start:Station,t:number):Station{
  const foot={x:footSite,z:0}
  const [a,b]=plaque.walk,[c,d]=plaque.back
  return walkPath(t,start,start.heading)
    .turn(Math.atan2(round[0].x-start.x,round[0].z-start.z),a,a+.8)
    .move(round[0],a+.3,a+1.9)
    .move(round[1],a+1.6,a+3.2)
    .move(foot,a+2.9,b,round[1])
    .turn(facingEagle,b-1.3,b)
    .turn(Math.atan2(round[1].x-foot.x,round[1].z-foot.z),c,c+.9)
    .move(round[1],c+.4,c+1.4)
    .move(start,c+1.2,d,round[0])
    .turn(start.heading,d-.9,d)
    .result()
}
/** On the pad, 0 to 1: how far up he is. */
export const onPad=(t:number)=>smooth(plaque.up[0],plaque.up[1],t)*(1-smooth(plaque.down[0],plaque.down[1],t))
