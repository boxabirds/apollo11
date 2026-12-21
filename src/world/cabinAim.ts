import {V,type Camera} from '../gpu/geometry.ts'
import {clamp,DEG,mix,smoother} from '../flight/math.ts'
import {cm,controlById,motorReady} from '../flight/cabinControls.ts'
import {targetControl,type CabinJob} from '../flight/cabinJob.ts'
import {dsky} from '../../models/console.mjs'
import {lensRange} from './lensLimits.ts'

const cos=Math.cos(60*DEG),sin=Math.sin(60*DEG)
/** Millimetres on the display panel, measured from the handbook drawing.
 * This is the transform used by drawCabin, including the panel tilt. */
export const panelPoint=(x:number,y:number,z=0)=>V(x*.001,1.57+(.001*y*cos-z*sin),.038+(.001*y*sin+z*cos))

export function gimbalReadings(j:CabinJob){
  const c=j.control,manual=c.controller==='clockwise'
  const trim=(id:string)=>parseFloat(c.position[id].replace('−','-'))
  return {
    pitch:motorReady(c,'pitch')?manual?trim(cm.trimP):j.flight.pitch:0,
    yaw:motorReady(c,'yaw')?manual?trim(cm.trimY):j.flight.yaw:0
  }
}

export function insideJob(j:CabinJob){
  // In Medium the approval releases the view. Start the glide in the
  // remaining countdown so ignition is visible. Hard needs bank B next.
  if(j.stage==='done'||j.stage==='ready'&&j.level==='medium')return false
  if(j.stage==='burn')return j.level==='hard'&&j.line===0
  return !j.cutoff||j.level==='hard'
}

type Point={x:number,y:number,height:number}
const display={x:dsky.x,y:dsky.y,height:.364}
const gpi={x:-626,y:-213,height:.234}
const overview={x:-545,y:-115,height:.72}
function aim(j:CabinJob,focus?:string):Point{
  if(focus==='area'){
    // The less assisted views show the working area without singling
    // out the correct control. A tap or arrow choice brings it closer.
    const panel=controlById.get(targetControl(j)??'')?.panel
    if(panel===1)return {x:-783,y:-136,height:.68}
    if(panel===3)return {x:554,y:-180,height:.49}
    return display
  }
  const target=focus??targetControl(j),v=target&&controlById.get(target)
  if(!focus&&j.stage==='stroke')return gpi
  if(!focus&&j.level==='medium'&&j.stage==='enable')return overview
  if(!v||v.key)return display
  return {x:v.x,y:v.y,height:v.kind==='wheel'?.24:.31}
}
type Look={from:Point,point:Point,to:Point,start:number,seconds:number}
const reduced=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):undefined
const moves=new WeakMap<CabinJob,Look>()
const focusOn=new WeakMap<CabinJob,string>()
export function focusControl(j:CabinJob,id?:string){
  if(id)focusOn.set(j,id)
  else focusOn.delete(j)
}
// Moving the head along the console lets the panel stay legible all the
// way to panel 3. This is a viewing aid. The instrument model never moves.
export function aimCabin(cam:Camera,j:CabinJob,clock:number,aspect:number,yaw:number,pitch:number,zoom:number){
  const to=aim(j,focusOn.get(j))
  let move=moves.get(j)
  if(!move||clock<move.start){
    move={from:to,point:to,to,start:clock,seconds:.5}
    moves.set(j,move)
  }
  if(move.to.x!==to.x||move.to.y!==to.y||move.to.height!==to.height){
    const from=move.point
    const distance=Math.hypot(to.x-from.x,to.y-from.y)
    move={from,point:from,to,start:clock,seconds:reduced?.matches ? .12 : .29+.87*clamp(distance/1240)}
    moves.set(j,move)
  }
  const {from}=move,t=smoother(0,1,(clock-move.start)/move.seconds)
  const sweep=reduced?.matches?0:Math.hypot(to.x-from.x,to.y-from.y)*.0004
  const x=mix(from.x,to.x,t),y=mix(from.y,to.y,t)
  const height=mix(from.height,to.height,t)+sweep*4*t*(1-t)
  move.point={x,y,height}
  const span=Math.max(height,Math.max(.185,height*.63)/aspect)
  // Look down past the commander's knee at the low switches. Lean
  // inboard to see the outer gyro controls past the breaker panel.
  // Interpolate on the way to the next control as well as at each end.
  const low=smoother(228,340,-y),outboard=smoother(792,958,-x)
  const lean=Math.max(low,outboard)
  const depth=mix(.307+Math.min(.16,height*.12),.206,lean)
  const up=V(0,cos,sin)
  const centre=panelPoint(x,y-65*span)
  cam.eye.copy(panelPoint(x+144*outboard,y-65*span+95*low+41*outboard,depth))
  cam.vertical.copy(up)
  const range=cam.eye.distanceTo(centre)
  const ray=centre.sub(cam.eye).normalize().applyAxisAngle(V(1,0,0),clamp(pitch,-1.45,1.45)).applyAxisAngle(up,yaw)
  cam.target.copy(cam.eye).addScaledVector(ray,range)
  cam.fov=2*Math.atan(.5*span*clamp(zoom,...lensRange)/range)/DEG
}
