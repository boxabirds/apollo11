import {angle,clamp,mix,smooth} from './math.ts'

export type Mark={x:number,z:number,heading:number}
export const mark=(x:number,z:number,heading:number):Mark=>({x,z,heading})
export type Key=[time:number,position:Mark]
// Accelerate and brake in the first and last fifth of each leg.
export function walkFraction(start:number,end:number,t:number){
  const u=clamp((t-start)/(end-start))
  return (u<.2?2.5*u*u:u>.8?.8-2.5*(1-u)**2:u-.1)/.8
}
export function surfaceRoute(track:readonly Key[],t:number):Mark{
  for(let i=1;i<track.length;i++){
    const [end,b]=track[i]
    if(end<t)continue
    const [start,a]=track[i-1],u=clamp((t-start)/(end-start))
    const q=walkFraction(start,end,t)
    return {x:mix(a.x,b.x,q),z:mix(a.z,b.z,q),heading:a.heading+angle(b.heading-a.heading)*smooth(0,1,u)}
  }
  return track.at(-1)![1]
}
