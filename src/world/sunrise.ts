import {DEG,clamp,smoother} from '../flight/math.ts'
import {ridgeSunrise,firstLight} from '../flight/pace.ts'
import {GET} from '../flight/transfer.ts'
import {V,type Frame} from '../gpu/geometry.ts'
import {composeView,type Tracking} from './firstCamera.ts'

// The first two flight minutes after the descent-orbit burn pass in
// about three seconds. Integrate a continuous approximation to the
// two rate ramps in pace.ts, v² = v0² + 2 a x. The 7× shoulder rounds
// the transition into 5× at typical frame rates. The same flight time
// gives the same view even on a seek, pause or manual clock.
const accel=170,shoulder=7
const duration=(x:number,v:number)=>x<0?x/v:2*x/(v+Math.sqrt(v*v+2*accel*x))
function approach(t:number){
  const start=GET.doi+31,elapsed=t-start,span=ridgeSunrise-6-start
  const mid=span*.5+(shoulder**2-1)/(4*accel)
  const total=duration(mid,1)+duration(span-mid,shoulder)
  const local=elapsed<mid?duration(elapsed,1):total-duration(span-elapsed,shoulder)
  return smoother(-.15,total+.28,local)
}

// Track the point on the limb directly below the Sun, letting the
// disc itself rise through the frame. Never move a light, vehicle or
// occluding body to compose a shot. The Sun's azimuth and the horizon
// dip come from the same local frame and radius as the sky shader.
export function sunrise(view:Tracking,f:Frame,t:number,aspect:number,lunar=false){
  const dt=t-(lunar?ridgeSunrise:firstLight)
  const weight=lunar?approach(t)*smoother(711,26,dt):
    smoother(-144,-14,dt)*smoother(92,14,dt)
  if(!weight)return
  const lens=lunar?42:43
  const tan=Math.tan(lens*DEG*.5)*Math.max(1,.78/aspect)
  const x=.565*tan*Math.min(aspect,1.85),y=.305*tan
  const ratio=lunar?f.moonSize:f.earthSize
  const bearing=Math.asin(clamp(x/Math.hypot(1,x,y)/ratio))
  const yaw=Math.atan2(f.sun.x,f.sun.z)+bearing
  const elev=Math.atan2(-Math.sqrt(Math.max(0,1-ratio*ratio)),ratio*Math.cos(bearing))-Math.atan(y)
  const offset=V(Math.sin(yaw)*Math.cos(elev),Math.sin(elev),Math.cos(yaw)*Math.cos(elev))
  composeView(view,view.at,offset.multiplyScalar(lunar?-21:-46),lens,weight)
  // Meter for the shaded side of the vehicle, up to one extra stop.
  f.exposure*=1+(lunar?1:.44)*weight
}
