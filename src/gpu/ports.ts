import type {Vector3} from 'three'
import {V,type Camera} from './geometry.ts'
import {DEG} from '../flight/math.ts'

// Columbia's five windows, seen from inside (m, cabin axes). The openings are those of cmSun in
// cabin.wgsl. Clouds are worked out only where one of them is on the screen.
const MARGIN=.045              // m, wider than the glass and the soft edge of the cloud map
const COVER_OFF=197.91         // s, the boost cover leaves with the escape tower
type Port=Vector3[]
const both=[-1,1] as const
const rendezvous=(k:number):Port=>[[-.108,-.038],[.095,-.038],[.13,.292],[-.108,.292]].map(([x,z])=>{
  const wide=x<0?x-MARGIN:x+MARGIN,deep=z<0?z-MARGIN:z+MARGIN
  return V(k*(.61-wide),1.242,.713+deep)
})
const side=(k:number):Port=>both.flatMap(a=>both.map(b=>V(k*.966,.924+a*(.1651+MARGIN),.675+a*b*(.1651+MARGIN))))
const tilt=61.2*DEG,axis=V(0,Math.cos(tilt),Math.sin(tilt)),up=V(0,Math.sin(tilt),-Math.cos(tilt))
const hatch:Port=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>V(0,1.18897,1.48583).addScaledVector(axis,-.094)
  .addScaledVector(up,b*(.1143+MARGIN)).add(V(a*(.1143+MARGIN))))
// Through the cover only the hatch window and the commander's forward window look out.
const forward=[rendezvous(-1),rendezvous(1)],covered=[hatch,...forward],clear=[...covered,side(-1),side(1)]
// While the crew boards, the whole doorway is open: hatchFrame in hatch.mjs, at the pose in cabin.ts.
const doorway:Port=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>V(a*(.443+MARGIN),b*(.37+MARGIN),-.15)
  .applyAxisAngle(V(1),-28.8*DEG).add(V(0,1.125,1.521)))
const boarding=[doorway,...forward]
export const cabinPorts=(time:number,open=false)=>open?boarding:time<COVER_OFF?covered:clear

export type Area=[number,number,number,number] // left, top, right, bottom, as shares of the picture
/** Where the windows are on the screen. The part of an outline behind the eye is cut off. */
export function portAreas(list:Port[],cam:Camera):Area[]{
  const out:Area[]=[],e=cam.vp.elements
  for(const port of list){
    const a:Area=[1,1,0,0]
    const p=port.map(({x,y,z})=>[0,1,3].map(k=>e[k]*x+e[k+4]*y+e[k+8]*z+e[k+12]))
    const add=(x:number,y:number,w:number)=>{
      const u=.5+.5*x/w,v=.5-.5*y/w
      a[0]=Math.min(a[0],u);a[1]=Math.min(a[1],v);a[2]=Math.max(a[2],u);a[3]=Math.max(a[3],v)
    }
    p.forEach(([x,y,w],i)=>{
      const [x1,y1,w1]=p[(i+1)%p.length]
      if(w>=cam.near)add(x,y,w)
      if((w>=cam.near)!==(w1>=cam.near)){
        const t=(cam.near-w)/(w1-w)
        add(x+t*(x1-x),y+t*(y1-y),cam.near)
      }
    })
    const c=a.map(x=>Math.max(0,Math.min(1,x))) as Area
    if(c[2]>c[0]&&c[3]>c[1])out.push(c)
  }
  return out
}
/** A hatch that closes or a cover that leaves changes the windows under a still camera. */
export function sameAreas(a?:Area[],b?:Area[]){
  if(!a||!b)return a===b
  if(a.length!==b.length)return false
  for(let i=0;i<a.length;i++)for(let k=0;k<4;k++)if(a[i][k]!==b[i][k])return false
  return true
}
