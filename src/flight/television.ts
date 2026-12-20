import {fromCompass} from './terrain.ts'
import {reflectorSite} from './science.ts'
import type {State} from './state.ts'

// The lunar surface television camera and the close-up camera, as the
// record places them. The commander takes the television camera from the
// equipment bay to its tripod in tvDeploy.ts. The stereo camera is carried to
// the instruments in world/closeupCamera.ts. Earlier saves use the
// approximate offset below. The later return to the table uses the clock.
const met=(h:number,m:number,s:number)=>h*3600+m*60+s
// SP-4029 timeline: a clear picture at 109:22:00. ALSJ 109:22:11, the
// picture is "upside-down on our monitor"; it is turned upright just
// after 109:22:34, once Goldstone's switch is set to inverted.
export const tvPicture=met(109,22,0)
export const tvUpright=met(109,22,34)
// ALSJ 109:50:59 "I'm going to change (TV) lenses", 109:51:35 "You can
// tell it's a longer focal length lens".
export const tvLensChange=met(109,51,35)
// ALSJ note after 109:55:02: "Sometime between 109:55:19 and 109:55:25, the
// inverter switch at Parkes is changed in anticipation of Neil setting the
// camera upright on the surface." Here as he turns it over (tvDeploy.ts).
export const tvSwitchBack=met(109,55,19)
// The two lenses, as marked on the camera's top cover: 80° wide angle
// and 35° lunar day. Taken here as the horizontal field of the 4:3 picture.
export const wideField=80,dayField=35
// Westinghouse lunar camera, slow-scan mode: 320 lines at 10 frames/s.
export const tvLines=320,tvRate=10
export const tvAspect=4/3
// The 2012 ALSJ site map (a11photomapVP120124) puts the tripod 15.7 m
// west and 18.9 m north of Eagle's centre, 14.3 m from the flag.
export const tvSite=fromCompass(15.7,18.9)
// The camera was "pointed at the MESA area" (ALSJ note at 110:02:53).
export const tvAim={x:2.6,y:1.2,z:2.2}

export const tvAvailable=(s:Pick<State,'phase'|'time'>)=>s.phase==='eva'&&s.time>=tvPicture
export const tvField=(time:number)=>time<tvLensChange?wideField:dayField
export const tvInverted=(time:number)=>time>=tvPicture&&time<tvUpright
/** The stations turn the picture over: from 109:22:34, for the camera
 * upside down in the bay, until it is turned upright to go on its tripod. */
export const tvTurned=(time:number)=>time>=tvUpright&&time<tvSwitchBack
/** What the television view is, for its label: the camera's place and
 * that this was the picture Houston received. */
export const tvViewName=(place:'bay'|'hand'|'tripod')=>
  'TV camera '+(place==='bay'?'on the equipment bay':place==='hand'?'in the commander’s hands':'on its tripod')+' · what Houston saw'
/** The camera button's tooltip. On the Moon it lists the views, and says
 * the TV camera joins them once its picture reaches Houston. */
export function viewTip(s:Pick<State,'phase'|'time'>){
  const base='Change camera (C)'
  if(s.phase!=='eva')return base
  return base+' · Tracking, overhead, helmet'+(tvAvailable(s)?', TV camera':
    '. The TV camera joins them once the equipment bay is down and its picture reaches Houston.')
}
/** Index of the slow-scan frame on screen at a clock reading in seconds. */
export const tvFrame=(clock:number)=>Math.floor(clock*tvRate)
/** The view after this one: tracking, overhead, helmet and, once the
 * camera works, the television picture. */
export const nextView=(mode:number,tv:boolean)=>mode+1<(tv?4:3)?mode+1:0

// ALSJ 110:59:28: left "standing upright on a boulder about 2 meters
// northeast of the LR-Cubed" (3 m in the note at 111:10:49). At 111:12:31
// the commander has it again; at 111:22:34 it is "underneath the MESA".
// When it was set down there is not recorded: here as soon as he has it.
export const closeupOnRock=met(110,59,28),closeupToBay=met(111,12,31)
export const closeupPlace=(time:number)=>time<closeupOnRock?'stowed':time<closeupToBay?'rock':'bay'
export const closeupRock=()=>{
  const offset=fromCompass(-2.5*Math.SQRT1_2,2.5*Math.SQRT1_2)
  return {x:reflectorSite.x+offset.x,z:reflectorSite.z+offset.z}
}
