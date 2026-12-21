import {staff} from '../data/flagKit.ts'
import {stationDelay} from './mesa.ts'
import {clamp,mix,smooth} from './math.ts'
import type {State} from './state.ts'

// Local seconds of work, separate from the reconstructed historical clock.
export const kitGate=31.378+stationDelay
export const secondPin=2.22
export const unpackDelay=6.30
export const unpackSeconds=16.36+unpackDelay
export const peelStart=7.986, peelEnd=10.594
export const tableEnd=kitGate+unpackSeconds
export const flagSeconds=24.64
export const flagHolds=[2.4,5.64,16.42] as const
export const spreadAt=10.92
// The debrief describes an immovable slide. Two attempts take up
// clearance in the joint, then release it without permanent extension.
export const barTravel=(t:number)=>smooth(5.919,6.983,t)*(1-smooth(7.165,7.827,t))
  +.832*smooth(7.919,8.934,t)*(1-smooth(9.149,9.689,t))
// SP-214 describes easy penetration through 4–5 in, then resistance.
export const penetrometer=(t:number)=>(4.5*smooth(16.862,18.342,t)+2.5*smooth(18.612,20.178,t))/7
export const swingLatch=(t:number)=>smooth(2.531,5.053,t)
export const lockCatch=(t:number)=>smooth(4.396,4.929,t)*(1-smooth(5.089,5.539,t))
export const shoulderAngle=(t:number)=>-.5*Math.PI*(1-swingLatch(t))+.066*lockCatch(t)
// Shared hardware motion for the renderer and the cloth integrator.
export const flagDepth=7*.0254
export const flagTilt=2*Math.PI/180
export const poleClearance=(t:number)=>.043*(1-smooth(15.934,16.401,t))
export const inclination=(t:number)=>flagTilt*smooth(16.361,19.62,t)
export const liftToMouth=(t:number)=>.235+.441*smooth(10.621,11.74,t)+(staff.lower+.043+.136-.676)*smooth(12.139,13.701,t)
// Keep the folded mast to the right of the camera. Present the
// leading end beyond the lens before bringing it over the socket.
export const staffForward=(t:number)=>-.032+.062*smooth(9.97,11.38,t)
export const staffAcross=(t:number)=>.039-.038*smooth(10.31,11.56,t)
export const alignPoles=(t:number)=>smooth(13.89,14.726,t)
export const seatGap=(t:number)=>.136*(1-smooth(14.726,15.167,t))
export const slideTogether=(t:number)=>smooth(15.167,15.91,t)
export const salute=(t:number)=>smooth(21.515,22.783,t)*(1-smooth(23.492,24.612,t))

export function upgradeFlag(s:State){
  const a=s.astronaut
  if(a.flagVersion)return
  if(a.work===2&&a.workAt>kitGate){
    a.workAt=kitGate+(a.workAt-kitGate)*unpackSeconds/(38.71-31.378)
  }
  if(a.work===3||a.flag){
    const prev=[0,1.716,3.681,7.14,10.35,15.34]
    const next=[0,flagHolds[0],flagHolds[1],spreadAt,flagHolds[2],flagSeconds]
    const convert=(old:number)=>{
      for(let i=1;i<prev.length;i++)if(old<=prev[i]){
        if(old===prev[i])return next[i]
        return mix(next[i-1],next[i],clamp((old-prev[i-1])/(prev[i]-prev[i-1])))
      }
      return flagSeconds+old-15.34
    }
    if(a.flag)a.flagT=convert(a.flagT)
    if(a.work===3)a.workAt=convert(a.workAt)
  }
  a.flagVersion=1
}
