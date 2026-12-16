import {clamp,mix} from './math.ts'

// ALSJ 109:22:48–109:23:11, 109:39:57–109:42:53, 111:25:04,
// 111:37:22–111:37:47. The individual foot and hand cues are an
// interpolation. Keep the load transfers in real seconds. Compress
// the conversation, waiting at the hatch and stowing the line.
export const crawlTime=9.55
export const exitCrawl=crawlTime+.651
export const dropTime=1.147
export const climbTime=14.47
export const jumpTime=(pilot:boolean)=>pilot?dropTime:1.436
export const launchRung=(pilot:boolean)=>pilot?1:3
export const padApproach=3.17

// Each swing begins and ends with both feet on the ladder. Allow time
// for the long transfer from the high porch to the first narrow tread.
const down=[1.843,1.804,1.085,1.136,1.033,1.11,1.097,1.071,1.124,1.084,1.046]
const reverse=[2.012,1.989,1.213,1.217,1.142,1.125,1.137,1.176,1.201,1.18,1.12]
const sum=(a:number[],n:number)=>a.slice(0,n).reduce((p,q)=>p+q,0)
export const travelTime=.348+sum(down,down.length)+.437
export const dropAt=exitCrawl+travelTime
export const firstPad=dropAt+dropTime
// Only the first crew member works the MESA release. The second steps
// straight through, so keep both feet and the pilot on the same clock.
export const topRung=exitCrawl+.348+sum(down,2)
// The second crew member first falls about an inch short. The successful
// second attempt uses the same rung-to-pad flight as the commander.
export const repeatAt=firstPad+2.571
export const pilotStep=repeatAt+5.16
export const ladderTime=pilotStep+padApproach
export function rungPhase(time:number,climbing:boolean,pilot:boolean){
  const skip=climbing?launchRung(pilot)-1:0
  const count=down.length-skip
  const rhythm=climbing?reverse:down
  const run=sum(rhythm,count)
  const t=clamp((time-exitCrawl-.348)/(travelTime-.785))*run
  let mark=0
  for(let i=0;i<count;i++){
    const duration=rhythm[i]
    if(t<mark+duration)return {steps:i+(t-mark)/duration,skip}
    mark+=duration
  }
  return {steps:count,skip}
}
export const upClock=(t:number,pilot:boolean)=>mix(dropAt,exitCrawl,clamp((t-jumpTime(pilot))/(climbTime-jumpTime(pilot))))

