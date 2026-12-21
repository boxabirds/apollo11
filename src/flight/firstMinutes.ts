// ALSJ, One Small Step, 109:38:36–109:49:06. The pilot comes out while
// the commander photographs him, then both try their balance. Keep the
// existing blanket, plaque and TV operations in sequence after this.
// The clock is relative to the start of the pilot's crawl out of Eagle.
import {mark,surfaceRoute,type Key} from './surfaceRoute.ts'
import {job} from './jobs.ts'
import {waitingAtBay,tableYaw,buddyReturn} from './mesa.ts'
import {dropAt,exitCrawl,firstPad,ladderTime,repeatAt} from './ladder.ts'
import {clamp,mix} from './math.ts'
import type {State} from './state.ts'

export const walkOut=11.25
export const meetingEnd=ladderTime+35
export const elapsedOutside=(s:State)=>s.age-s.astronaut.pilotAt
export const firstMinutes=(s:State)=>{
  const a=s.astronaut
  return a.joined&&a.work===job.station&&!a.staging&&!a.workAt
}
const get=(m:number,s:number)=>109*3600+m*60+s
const events=[
  [-walkOut,get(37,8)],[-4,get(39,11)],[0,get(39,43)],[1.7,get(39,57)],
  [5.7,get(40,27)],[exitCrawl,get(41,56)],[dropAt-1.64,get(42,28)],
  [dropAt-.16,get(42,42)],[firstPad,get(42,50)],[repeatAt,get(43,1)],
  [ladderTime,get(43,16)],[ladderTime+3,get(43,47)],[ladderTime+7,get(44,23)],
  [ladderTime+15.3,get(44,54)],[ladderTime+20,get(45,45)],
  [ladderTime+27,get(46,25)],[ladderTime+33,get(47,52)],[meetingEnd,get(47,57)]
]
export const blanketsOff=get(49,6)
export function earlyClock(t:number,roll:number){
  for(let i=1;i<events.length;i++){
    const [end,b]=events[i]
    if(t>end)continue
    const [start,a]=events[i-1]
    return mix(a,b,clamp((t-start)/(end-start)))
  }
  return mix(events.at(-1)![1],blanketsOff,clamp(roll/4.21))
}

// Digitised to about 0.2 m from Pustynski's 24 January 2012 map,
// https://apollojournals.org/alsj/a11/a11photomapVP120124.pdf . Use the
// same side of the ladder, but stay outside the model's solid MESA for
// 5871. Intervening steps, jumps and exact shutter instants are estimates.
const start={...waitingAtBay,heading:tableYaw}
const landing={...buddyReturn,heading:-Math.PI/2}
const under=mark(6.13,-3.42,-1.01),watch=mark(6.86,-3.74,-.7)
const after=(t:number,place:Key[1]):Key=>[ladderTime+t,place]
const commander:Key[]=[
  [-walkOut,start],[-9.1,mark(4.44,3.67,2.42)],[-6.2,mark(5.8,2.19,2.98)],
  [-2.1,mark(5.87,-.85,-1.27)],[1.98,mark(5.87,-.85,-1.27)],
  [5.43,mark(6.05,-3.14,-.82)],[5.95,mark(6.05,-3.14,-.82)],
  [6.56,under],[8.09,under],[10.59,mark(7.52,-2.7,-.99)],[12,mark(7.52,-2.7,-.99)],
  [15,watch],after(16,watch),after(19,mark(6.73,-2.06,-.59)),
  after(23,mark(6.63,.79,-.82)),after(26.6,mark(4.82,2.42,-1.21)),
  after(27.7,mark(4.82,2.42,-1.21)),after(30.6,mark(4.03,2.91,-2.98)),
  after(33.25,mark(4.03,2.91,-2.98)),[meetingEnd,start]
]
const pilot:Key[]=[
  after(0,landing),after(3,landing),after(6,mark(5.86,.87,-1.98)),
  after(12,mark(5.86,.87,-1.98)),after(15,mark(5.33,.1,-1.17)),
  after(18,mark(5.33,.1,-1.17)),after(21,mark(5.23,-.83,-1.87)),
  after(24,mark(5.23,-.83,-1.87)),after(27,mark(5.45,-.48,-2.42)),
  after(31,mark(5.38,.82,-1.95)),after(35,landing)
]
export const outsideCrew=(second:boolean,t:number)=>surfaceRoute(second?pilot:commander,t)

// 109:44:28 commentary times only the last flight at about 1.6 seconds.
// Spread the three jumps across the pause before the pilot bends down.
export const highJumps=[7,10.17,13.24],shortHops=[6.69,9.41]
export const sinceLanding=(s:State)=>elapsedOutside(s)-ladderTime
const view=(frame:number,t:number,x:number,y:number,z:number)=>({frame,t,target:{x,y,z}})
export const descentPhotos=[
  view(5862,1.7,2.56,3.72,0),view(5863,5.7,2.66,3.93,0),
  view(5864,6.94,0,.5,0),view(5865,7.99,0,.16,-4.25),
  view(5866,10.91,2.96,3.55,0),view(5867,dropAt-1.63,3.82,1.97,0),
  view(5868,dropAt-.16,3.96,1.51,0),view(5869,firstPad+.41,4.24,1.13,0),
  view(5870,ladderTime+27,0,.15,4.25),view(5871,ladderTime+33,3.17,.25,-.61)
]
export function outsideGuide(t:number){
  const u=t-ladderTime
  return t<0?'Moving southwest of the ladder to photograph the pilot.':
    t<exitCrawl?'Checking the backpack as the pilot clears the hatch.':
    t<firstPad?'Photographing the descent and the ground beneath Eagle.':
    u<0?'The pilot is testing the jump back to the bottom rung.':
    u<6?'The pilot is examining the strut and the powder at his feet.':
    u<15?'Trying three high jumps to check balance in lunar gravity.':
    u<24?'The pilot is checking the landing pad and the ground under the engine.':
    'Photographing the north probe and the area behind the ladder.'
}

// The plaque immediately follows the blanket. Shared with the TV hold.
export const plaqueSeconds=28
