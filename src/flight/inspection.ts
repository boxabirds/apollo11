// ALSJ, Mobility and Photography, 110:35:56–110:52:20. The two tracks
// share one elapsed time, including through a hold or a saved hand-off.
// docs/audit/surface-record.md distinguishes reference times from estimates.
// Eagle coordinates in metres, +x toward the ladder, +z toward the north pad.
import {mark,surfaceRoute,type Key} from './surfaceRoute.ts'
import {boxStation,bulkStation,stationSite,tableYaw} from './mesa.ts'
import {job} from './jobs.ts'
import type {State} from './state.ts'

export const inspectionStart=mark(5.58,.82,-1.87)
export const inspectionEnd=130
export const nearTable={...boxStation,heading:tableYaw}
// 1.2 m from the commander: any nearer and the arms that meet are in the other man's suit.
export const ladderOffer=mark(4.53,2.43,-.286)
// Open both stances to the hands that meet. With the commander still
// facing the table his left arm would have to reach through his suit.
const ladderReceive={...nearTable,heading:1.847}
export const eastOffer=mark(-5.48,.63,-2.63)
export const eastReceive=mark(-5.48,-.59,-.5)
// Then each takes a small step back to where he goes on from. It is over well before the job is,
// or their feet are not at rest in time and everything after it comes later.
const eastPassed=127.8,steppedBack=129.2,pilotGoesOn=mark(-5.48,.52,-2.63),commanderGoesOn=mark(-5.48,-.48,-.5)
export const pickup=mark(3.86,3.10,tableYaw)
const get=(m:number,s:number)=>110*3600+m*60+s

// Anchors are mission time, motion and hand poses use simulation seconds.
// The pilot steps left between the two east footpad exposures (ALSJ 110:51:29).
export const inspectionClock=[
  [7,get(39,56)],[16,get(40,58)],[19,get(41,7)],[23,get(41,25)],
  [28,get(42,1)],[30,get(42,14)],[34,get(42,39)],[36,get(42,50)],
  [42,get(43,18)],[45,get(43,33)],[49,get(44,3)],
  // The ALSJ note after 110:44:03 gives ~25 s between the first two pairs.
  [56.5,get(44,18)],[64.5,get(44,43)],[78.6,get(45,34)],
  [88,get(47,18)],[95,get(48,5)],[108,get(50,26)],[118,get(51,29)],
  [123,get(52,0)],[126,get(52,16)],[inspectionEnd,get(52,25)]
]
export const inspectingEagle=(a:State['astronaut'])=>a.work===job.inspection&&!a.staging
export const exchanges=[
  {pilot:ladderOffer,commander:ladderReceive,offer:[16.5,18.3],take:[18.4,21]},
  {pilot:eastOffer,commander:eastReceive,offer:[123.3,125.1],take:[125.2,eastPassed]}
] as const
/** The camera goes from the pilot's chest to the commander's. */
export const passingOver=({astronaut:a}:State)=>inspectingEagle(a)&&exchanges.some(({offer,take})=>a.workAt>=offer[0]&&a.workAt<take[1])
// ALSJ cannot distinguish a direct return from a pickup at the MESA.
// Use the table. The man putting the camera down leaves before the other reaches in.
export const setCamera=[34,36] as const
export const takeCamera=42.5
export const liftGold=[46,49] as const
export const surveyStops=[18.4,29,34,46,56,125.2] as const
export function surveyGuide(t:number,hold:boolean):[string,string]{
  if(hold){
    if(t===18.4)return ['Take the Hasselblad','The pilot has finished photographing the plaque.']
    if(t===29)return ['Photograph the sample area','Include the scooped soil and the north leg.']
    if(t===34)return ['Set down the Hasselblad','Leave it on the equipment table for the pilot.']
    if(t===46)return ['Take the close-up camera','Use its long handle to set the hood over the soil.']
    if(t===56)return ['Take a stereo pair','Press the trigger with the hood resting on the surface.']
    return ['Take the Hasselblad','The pilot needs both hands to unload the experiments.']
  }
  return ['',t<16?'The pilot is checking the foil and photographing the plaque.':
    t<22?'Taking the camera from the pilot.':t<34?'Recording where the samples came from.':
    t<46?'Passing the camera back via the table.':t<57?'Setting the stereo camera over undisturbed soil.':
    t<82?'Photographing the soil while the pilot takes a panorama.':
    t<108?'Checking the north leg and the ground below Eagle.':
    t<122?'The pilot is photographing Earth and the east footpad.':'Meeting at the east leg before unloading the experiments.']
}

const atBox={...bulkStation,heading:tableYaw}
const atBay={...stationSite(0.971,-0.7),heading:tableYaw}
const commander:Key[]=[
  [0,nearTable],[7,mark(nearTable.x,nearTable.z,-2.03)],[14,ladderReceive],[21,ladderReceive],
  [23,mark(3.78,3.56,-.14)],[26,mark(3.38,4.19,-.23)],[30.6,mark(3.38,4.19,-.33)],
  [32,mark(3.78,3.64,-.19)],[32.35,mark(3.78,3.64,-.19)],[34,atBox],[36.5,atBox],
  [39,atBay],[49,atBay],[51,mark(3.25,4.23,-.24)],[55,mark(2.38,5.25,-.53)],
  [58,mark(2.38,5.25,-.53)],[63,mark(1.06,6.29,-.92)],[66,mark(1.06,6.29,-.92)],
  // AS11-40-5916 shows his pack at the left edge with the foil to the
  // right. Cross in front of the pilot before heading round to the east.
  [71,mark(1.04,10,.1)],[74,mark(1.04,10,.1)],
  [79,mark(.72,9.58,-2.6)],[82,mark(.72,9.58,-2.6)],
  [88,mark(-2.66,6.36,-2.68)],[91,mark(-2.66,6.36,-2.68)],
  [96,mark(-5.26,3.4,-2.81)],[99,mark(-5.26,3.4,-2.81)],
  [104,mark(-6.19,.36,-2.9)],[107,mark(-6.19,.36,-2.9)],
  [112,mark(-6.59,-1.3,-2.36)],[115,mark(-6.59,-1.3,-2.36)],
  [119,mark(-6.14,-1.74,1.61)],[123,eastReceive],[eastPassed,eastReceive],[steppedBack,commanderGoesOn]
]
// AS11-40-5905–5916. Sight the flag, TV, north horizon, east pad,
// MESA and finally the foil in that order (ALSJ image library). The
// overlap grows around the lander. Hold the feet still at each exposure.
const bearings=[2.14,1.51,.69,.33,0,-.5,-1.04,-1.56,-2.09,-2.67,-2.94,-3.23]
const panorama=bearings.map((heading,i)=>({frame:5905+i,t:61+1.6*i,heading}))
const pan:Key[]=panorama.flatMap(({t,heading})=>{
  const sight=mark(1.36,11.45,heading)
  return [[t-.22,sight],[t+.22,sight]] as Key[]
})
const pilot:Key[]=[
  [0,inspectionStart],[6,mark(5.48,.53,-2.1)],[9,mark(5.32,.04,-1.59)],
  [12,mark(5.32,.04,-1.59)],[14,mark(5.03,1.33,-2.21)],[16.5,ladderOffer],[21,ladderOffer],
  [23,mark(5.21,3.29,.32)],[26,mark(4.92,5.32,-.84)],[29,mark(3,6.43,-1.38)],
  [32,mark(1.13,6.36,-2.93)],[34,mark(1.13,6.36,-2.93)],[37,mark(3.17,5.58,1.8)],
  [39,mark(4.5,4.69,2.27)],[41,mark(4.94,3.33,-2.49)],[42.5,pickup],[45.88,pickup],
  [48,mark(5.31,3.27,.335)],[52,mark(4.88,6.02,-.24)],[56,mark(3.93,8.91,-.67)],
  ...pan,[81,mark(1.36,11.45,-3.18)],[88,mark(.68,5.86,-2.76)],[90,mark(.68,5.86,-2.76)],
  [93,mark(-1.18,5.79,2.51)],[96,mark(-1.18,5.79,2.51)],[99,mark(-2.71,5.31,2.66)],
  [102,mark(-2.71,5.31,2.66)],[107,mark(-4.51,4.53,2.55)],[111,mark(-4.51,4.53,2.55)],
  [117,mark(-5.62,1.35,2.39)],[118.4,mark(-5.62,1.35,2.39)],
  [120,mark(-5.95,.96,2.08)],[121,mark(-5.95,.96,2.08)],[123,eastOffer],[eastPassed,eastOffer],[steppedBack,pilotGoesOn]
]
export const inspectionCrew=(isPilot:boolean,t:number)=>surfaceRoute(isPilot?pilot:commander,t)

// Magazine S. The image library groups frames under transcript passages.
// Times below distribute them within the gestures, not measured shutter times.
// 5904 was accidental during the return via the MESA. Never pose a shot for it.
export type Exposure={frame:number,t:number,pilot:boolean,target?:{x:number,y:number,z:number}}
const photo=(frame:number,t:number,x:number,y:number,z:number,pilot=true):Exposure=>({frame,t,pilot,target:{x,y,z}})
export const exposures:readonly Exposure[]=[
  ...[9.25,10.45,11.65].map((t,i)=>photo(5897+i,t,3.82,1.15,0)),
  photo(5900,14,3.9,1.11,0),
  photo(5901,29.2,3.2,0,7.7,false),photo(5902,30.45,2.63,.72,6.9,false),
  photo(5903,32.14,2.02,.86,6.74,false),
  ...panorama.map(({frame,t})=>({frame,t,pilot:true})),
  photo(5917,88.1,0,.34,4.25),photo(5918,89.7,0,0,4.25),
  photo(5919,93.3,0,1.32,3.89),photo(5920,95.6,0,0,4.25),
  photo(5921,99.2,0,.43,0),photo(5922,101.7,0,5,0),
  photo(5923,108,0,18,0),photo(5924,110,0,18,0),
  photo(5925,118,-4.25,0,0),photo(5926,120.5,-4.25,0,0)
]
// Representative shutter actions with the Gold camera. No frame-level GET
// list survives for magazine W. Include the first location north of the MESA,
// then work round to the east leg as in the ALSJ, 110:44:03 to 110:52:20.
export const closeups=[56.5,64.5,72.5,80.5,89.5,97.5,105.5,113.5]
