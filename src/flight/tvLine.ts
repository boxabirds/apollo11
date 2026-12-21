import {Vector3} from 'three'
import {along,carried,onHead,pilotTv,tripodPlace,tripodStart,tv} from './tvDeploy.ts'
import {smooth} from './math.ts'
import {ground} from './terrain.ts'
import {stationSite} from './mesa.ts'
import type {State} from './state.ts'

const V=(x:number,y:number,z:number)=>new Vector3(x,y,z)
// The cable: its radius, how far its loops wander from the line it lies
// along, and their length along it (AS11-40-5872 shows loops; sizes ours).
export const cableRadius=.005
const loopSide=.06,loopLength=1.3,laid=.25

// Relative to the open MESA, with the same origin as fieldKit.station.
export const baySocket=V(.66,-.25,-.1)
export function cableOrigin(s:State){
  const d=s.descent,h=stationSite(),p=stationSite(baySocket.x,baySocket.z)
  return V(d.x+p.x,ground(d.x+h.x,d.z+h.z)+.841+baySocket.y,d.z+p.z)
}

/** Common survey for deployment and subsequent motion of the near end.
 * The camera's back only changes the survey before the head is fitted. */
export function trackOnSoil(s:State,u:number,exit:Vector3,plug=exit,paid?:number){
  const d=s.descent
  const lay=(x:number,z:number)=>V(x,ground(x,z)+cableRadius,z)
  // Where the slack lies: on the soil beside him, on the way out.
  const out=V(d.x+tripodStart.x-exit.x,0,d.z+tripodStart.z-exit.z).multiplyScalar(.3)
  const pile=lay(exit.x+out.x,exit.z+out.z)
  const nodes:Vector3[]=[]
  const reached=u>=tv.carry[0]?carried(u):0
  const track=[tripodStart]
  for(let q=laid;q<reached;q+=laid)track.push(along(q))
  if(u>=tv.carry[0])track.push(along(reached))
  const local=track.map(p=>lay(d.x+p.x,d.z+p.z))
  // Until the camera is on the tripod it lies from the slack to below it,
  // and comes to the tripod's foot as he sets the camera on the head.
  if(u<onHead){
    const under=lay(plug.x,plug.z).lerp(local[0],smooth(tv.mount[0],onHead,u))
    local.splice(0,local.length,lay(under.x,under.z))
  }else{
    const foot=tripodPlace(u)
    local.push(lay(d.x+foot.x,d.z+foot.z))
  }
  // Slack along the ground in gentle loops, fixed to the cable's length.
  const line=[pile,...local]
  let run=0
  nodes.push(line[0])
  // Leave some of the original coil in the slack at the foot of
  // the bay. A smaller loop pays out a few metres farther north.
  // Grow both as the pilot pulls, without changing the fixed ends.
  const curl=(p:Vector3,r:number,n:number)=>{
    for(let i=1;i<=n;i++){
      const a=2*Math.PI*i/n
      nodes.push(lay(p.x+r*(Math.cos(a)-1),p.z+r*Math.sin(a)))
    }
  }
  const coil=paid??smooth(pilotTv.pull[0]+1.2,pilotTv.pull[1],u)
  if(coil)curl(line[0],.347*coil,30)
  let loose=false
  for(let i=1;i<line.length;i++){
    const a=line[i-1],b=line[i],span=a.distanceTo(b),n=Math.max(1,Math.ceil(span/laid))
    const side=V(b.z-a.z,0,a.x-b.x).normalize()
    for(let k=1;k<=n;k++){
      const p=a.clone().lerp(b,k/n),r=run+span*k/n
      // The end at the camera is lifted off the soil, without loops.
      const free=i===line.length-1&&k===n?0:1
      p.addScaledVector(side,free*loopSide*Math.sin(2*Math.PI*r/loopLength))
      p.y=ground(p.x,p.z)+cableRadius
      nodes.push(p)
      if(!loose&&r>=3.63){
        loose=true
        const q=smooth(4.5,6.56,reached)
        if(q)curl(p,.177*q,16)
      }
    }
    run+=span
  }
  return nodes
}
