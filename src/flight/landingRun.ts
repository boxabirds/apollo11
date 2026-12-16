import {verticalSpeedFor} from './eagle.ts'
import {clamp,interpolate} from './math.ts'
import {fromCompass,SITE_YAW} from './terrain.ts'

const foot=.3048
// "The spacecraft was guided approximately 1100 feet downrange from the
// initial aim point" (Mission Report §5.3). The automatic targeting "was
// taking us right into a football-field-sized crater, with a large number
// of big boulders and rocks for about one or two crater diameters around
// it" (Armstrong at 102:55:16, Surface Journal).
export const overfly=1100*foot
/** Where the computer was steering before any redesignation, site frame. */
export const computerAim=fromCompass(-overfly,0)
/** Metres over the ground from Eagle to where Apollo 11 came down. */
export const siteAhead=(s:{descent:{x:number,z:number,aimX:number,aimZ:number}})=>
  Math.hypot(s.descent.aimX-s.descent.x,s.descent.aimZ-s.descent.z)

// The pilot's "forward" readings in ft/s, at 102:43:26, 43:46, 44:07,
// 44:16, 44:23, 44:33 and 44:45, 44:54, 45:08 and 45:25 (Surface Journal).
// The distance still to go at each is the sum of those readings back
// from contact, so it is derived. The last pair is the fitted approach at
// takeover, not a reading.
const toGo=[30,81,137,205,313,413,497,641,1334,2384,3018]
const called=[4,2,6,9,9,11,13,19,47,58,65]
/** Recorded forward speed with this far to go, metres and metres per second. */
export const forwardSpeed=(go:number)=>foot*interpolate(go/foot,toGo,called)
/** Change of that speed per metre, 1/s. */
function forwardSlope(go:number){
  const d=go/foot
  for(let i=1;i<toGo.length;i++)if(d<=toGo[i])return (called[i]-called[i-1])/(toGo[i]-toGo[i-1])
  return 0
}

// Seconds from a height to contact at the recorded sink rates.
const step=.05,ceiling=260
let fall:Float32Array|undefined
export function timeToContact(h:number){
  if(!fall){
    fall=new Float32Array(Math.ceil(ceiling/step)+1)
    for(let i=1;i<fall.length;i++)fall[i]=fall[i-1]-step/verticalSpeedFor((i-.5)*step)
  }
  const u=clamp(h,0,ceiling)/step,i=Math.min(fall.length-2,Math.floor(u))
  return fall[i]+(fall[i+1]-fall[i])*(u-i)
}

// "4 forward. Drifting to the right a little" at 102:45:25, fifteen seconds
// before contact with "approximately 2.1 ft/sec to the crew's left" and
// "negligible forward velocity" (Mission Report §5.4). Four feet per
// second along the track is 0.9 ft/s to the right of a cabin yawed 13.3°
// left. One steady push to the left joins the two.
const slide=15,left=2.1*foot,across=Math.tan(SITE_YAW)
const right=forwardSpeed(30*foot)*across
const push=(left+right)/slide
const offset=(tau:number)=>left*tau-.5*push*tau*tau
const entry={x:-30*foot,z:offset(slide)}
const hold=.077,trim=1.6
// Where the run would otherwise stop short of its mark or past it, as
// the attitude lags the last corrections. Measured on the assisted run.
const lag={x:.12,z:.06}

/** The commander's run from takeover to the chosen spot: ground velocity
 * to hold and the acceleration that goes with it, in the site frame. */
export function commanderRun(d:{x:number,z:number,h:number},aim:{x:number,z:number}){
  const x=d.x-aim.x+lag.x,z=d.z-aim.z+lag.z,tau=timeToContact(d.h)
  const go=Math.max(0,-x)
  // Past the spot, come back gently.
  const vx=x>0?-hold*x:forwardSpeed(go),ax=x>0?0:-forwardSlope(go)*vx
  if(tau<=slide){
    // One steady deceleration that stops over the mark at contact, which
    // from 30 ft out is the 4 ft/s of the last reading.
    const late=Math.max(tau,1),stop=x>0?vx:2*go/late
    return {vx:stop,ax:x>0?0:-stop/late,vz:push*tau-left+clamp(hold*(offset(tau)-z),-trim,trim),az:-push}
  }
  // Along the ground track, which crosses the cabin's axes at 13.3°.
  const line=entry.z+(x-entry.x)*across
  return {vx,ax,vz:vx*across+clamp(hold*(line-z),-trim,trim),az:ax*across}
}
