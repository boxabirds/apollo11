import type {Matrix4,Vector3} from 'three'
import {Frame,V} from '../gpu/geometry.ts'
import {clamp, mix, TAU, smooth, random, wrap} from '../flight/math.ts'
import {SEP1,SEP2} from '../flight/saturn.ts'
import {exhaust} from '../flight/launchExhaust.ts'
import {f1Exit} from '../flight/launchPropulsion.ts'
import {launchAir} from '../flight/launchAir.ts'
const endRadius=Math.sqrt(f1Exit/Math.PI)
const flameLength=235
const bright=Math.log(launchAir(27000).p),grey=Math.log(launchAir(40000).p)
// AS-501..503 flight evaluation §4.1.1. The visible flame stays bright
// through 25–28 km and becomes grey by 40 km. Use the AS-506 pressure
// profile to interpolate these observations independently of thrust.
export function plumeLight(pressure:number){
  return smooth(grey,bright,Math.log(Math.max(1,pressure)))
}

const rng=random(56789)
const seeds=Array.from({length:512},()=>[rng(),rng(),rng(),rng(),rng()])
export function puff(f:Frame,point:Vector3,w:number,h:number,type:number,rgb:number[],opacity:number,seed:number,a=0,b=0){
  if(opacity<=.001)return
  const c=f.cam
  if(point.clone().sub(c.eye).dot(c.forward)<-w)return
  f.effect(point,c.right.clone().multiplyScalar(w),c.up.clone().multiplyScalar(h),rgb,type,opacity,seed,a,b)
}
export function light(f:Frame,p:Vector3,width:number,color:number[],alpha:number){
  puff(f,p,width,width,7,color,alpha,0)
}
// World-space volumes. Each invocation describes a finite exhaust stream.
// There is deliberately no observer or projection in this representation.
export const kerosene=2,hydrogen=3,hypergolic=4,plasma=5,solid=7
export function jet(f:Frame,exit:Vector3,direction:Vector3,radius:number,length:number,kind:number,throttle:number,seed:number,thin=0){
  if(throttle<.002||f.jetCount*16>=f.jets.length)return
  const axis=direction.clone().normalize()
  const side=V().crossVectors(axis,Math.abs(axis.z)<.95?V(0,0,1):V(0,1,0)).normalize()
  const power=clamp(throttle)
  const size=length*mix(.39,1,Math.sqrt(power))*(1+thin*.17)
  // Conservative outer slopes of the integration domains. All density
  // profiles go to zero before the bounding surface, including in vacuum.
  const spread=kind===kerosene?.19+.36*thin:kind===hydrogen?.38+.19*thin:kind===plasma?.26:kind===solid?.31:.675
  f.jets.set([exit.x,exit.y,exit.z,radius,axis.x,axis.y,axis.z,size,
    side.x,side.y,side.z,kind,power,seed,thin,spread],16*f.jetCount++)
  if(kind===hydrogen||kind===hypergolic&&radius>.36){
    const energy=radius*radius*Math.sqrt(power)*(kind===hydrogen?2.08:1.64)
    if(energy>Math.abs(f.fire)){
      f.fire=kind===hydrogen?-energy:energy
      f.source.copy(exit).addScaledVector(axis,radius*.92)
    }
  }
}
export function stageVfx(f:Frame,base:Matrix4,t:number,pressure:number){
  const first=t<SEP1, second=t<SEP2&&!first
  const n=first||second?5:1
  const y=first?0:second?44.32:68.81
  const r=first?4.26:2.79
  const dir=V(0,-1,0).transformDirection(base)
  const rnd=f.clock
  const {power}=exhaust(t,pressure)
  const throttle=power.reduce((sum,level)=>sum+level,0)/n
  const thin=clamp(1-Math.pow(pressure/101325,.36))
  const initial=f.jetCount
  for(let i=n-1;i>=0;i--){
    if(power[i]<.002)continue
    const angle=(i-1)*TAU/4+TAU/8
    const p=V(i?r*Math.sin(angle):0,y,i?r*Math.cos(angle):0).applyMatrix4(base)
    jet(f,p,dir,first?endRadius:1.02,first?flameLength:38,first?kerosene:hydrogen,power[i],i+.46,thin)
  }
  if(first&&f.jetCount>initial){
    f.source.set(0,-4.7,0).applyMatrix4(base)
    const visible=plumeLight(pressure)
    f.fire=(.006+.994*visible*visible)*throttle*(.966+.052*Math.sin(rnd*52.7)+.048*Math.sin(rnd*81.5))*364
    // The same five source strengths feed the bright near field and
    // the cooler entrained wake. Local +X points at engine 1, local -Y
    // at engine 2. Neither the source positions nor the wake face the eye.
    const origin=V().applyMatrix4(base)
    const spoke=V(Math.sin(TAU/8),0,Math.cos(TAU/8)).transformDirection(base)
    const entrained=smooth(-2.1,2.6,t)*Math.sqrt(clamp(pressure/101325))*smooth(0,.35,visible)
    const length=flameLength*mix(.39,1,Math.sqrt(throttle))*(1+thin*.17)
    // The apparent cross section broadens with falling pressure.
    // Fit the envelope to VJSC 1425D instead of extending a cone to
    // arbitrarily large radii. Stop the free jet at the pad deflector.
    const width=2+8*Math.pow(101325/Math.max(50,pressure),.235)
    const extent=f.menu?31:f.altitude
    const cap=Math.min(length+96*entrained,Math.max(0,extent)+8.1)
    const cylinder=r+endRadius+Math.max(width,18*entrained)
    f.params.set([origin.x,origin.y,origin.z,r,spoke.x,spoke.y,spoke.z,power[0],
      power[1],power[2],power[3],power[4],endRadius,length,.17+.85*thin*thin,entrained,
      visible,width,cap,cylinder],140)
  }
}

export function vents(f:Frame,base:Matrix4,time:number){
  const opacity=1-smooth(-2.2,.62,time)
  if(opacity<=0)return
  const clock=f.clock
  // Vapour is denser than the ambient at the vent mouth. It spills and
  // warms before drifting along the launch platform.
  const sources=[[-4.69,37.78,1.7,1.15],[-3.1,22.65,4.16,.65],[4.86,39.84,2.3,.68],[-3.25,82.36,1.11,.63],[-4.6,64.6,.7,.36]]
  for(let s=0;s<sources.length;s++){
    const [x,y,z,q]=sources[s]
    const num=s===0?32:16
    for(let j=num-1;j>=0;j--){
      const [a,b,c,d]=seeds[s*34+j]
      const age=wrap((j+b*.61)/num+clock/(5.1*q+1.36),1)
      const r=(.37+Math.sqrt(age)*5.77)*q
      const disp=.41+(age*6.9)*q
      const p=V(x+Math.sign(x)*(disp+(a-.37)*r),y-21*age**1.36*q+(b-.6)*r,z+age*4.1+(c-.46)*r).applyMatrix4(base)
      const light=(.78+.41*d)*(x>0?.73:1)
      puff(f,p,r,r*1.28,1,[light,light*1.007,light*1.055],opacity*(.69+.23*a)*Math.pow(1-age,1.16),j*7.1+s)
    }
  }
}
export function padCloud(f:Frame,base:Matrix4,time:number){
  const clock=f.clock
  const ignition=smooth(-6.2,-1,time)
  if(time>49)return
  const intensity=.19+.81*ignition
  const spread=smooth(-4.8,6,time)
  // Water deluge and trench exhaust spreading outwards on both sides.
  const linger=1-smooth(12,48,time)
  for(let i=0;i<91;i++){
    const [a,b,c,d,e]=seeds[i+214]
    const age=wrap(a+clock*(.047+.018*e),1)
    const side=i%2?1:-1
    const x=(b-.56)*(11+74*age)+age*age*-17
    const z=side*(7+(8+6*b)*ignition+age*(5+42*spread))*(f.menu&&side>0?.43:1)
    const y=-9.65+age*age*(6+8*c)*ignition+(d-.5)*8+Math.min(13,time*.92)*ignition
    const size=(6.3+10*age)*(.61+.77*e)*(.50+.26*ignition+.42*spread)
    const heat=ignition*clamp((1-age)*1.23)*(1-smooth(3,11,time))
    const v=(.36+.49*c+.34*age)*(.77+.31*b)
    const point=V(x,y,z).applyMatrix4(base)
    const near=smooth(.8,2.8,point.distanceTo(f.cam.eye)/size)*smooth(.62,2,point.clone().sub(f.cam.eye).dot(f.cam.forward)/size)
    puff(f,point,size,size*(.64+.38*e),5,[v,v*.929,v*.905],intensity*near*linger*(1-smooth(.66,1,age)),i*.339,heat*(.22+.79*d))
  }
  if(time<=11&&ignition>0){
    for(const z of [-18,18,10])light(f,V(0,-1.4,z).applyMatrix4(base),17,[5.6,1.14,.107],ignition*(1-smooth(1.4,10,time)))
  }
}
