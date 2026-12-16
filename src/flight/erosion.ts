import {MOON_G} from './dynamics.ts'
import {bins,solidDensity} from './regolith.ts'
import {DEG,TAU,clamp,smooth} from './math.ts'
import {ground} from './terrain.ts'

// A steady, axisymmetric source over the footprint of the descent jet.
// Everything here is in SI apart from the sieve diameters, in µm. The
// solver never receives a camera, a frame interval or a mutable State.
// Sources, bounds and unresolved uncertainties in docs/audit/erosion.md.
export const dustAngle=2.6*DEG
export const erosionRadius=64
export const erosionColumns=512
const apparentOnset=120*.3048
const slope=Math.tan(dustAngle)
export const nozzle=.383
const load=12000
type Point={x:number;y:number;z:number}
type Bed=(x:number,z:number)=>number

// Fit to the scale and change of slope in Lane & Metzger (2015) fig. 5.
// Use their area-averaged reduction (1/8) for mass accounting. The
// annular quadrature below restores the faster central trajectories.
export function grainSpeed(height:number,diameter:number,power:number){
  const maximum=2000/Math.sqrt(diameter)*Math.min(1,(3.3/Math.max(.1,height))**.944)
  return .125*maximum*Math.sqrt(power)
}
export function erosionRate(height:number,normal:number){
  // Approximate loss of surface stress with the square of jet stand-off.
  // Rising above threshold or cutting thrust leaves no standing source.
  const power=Math.max(0,normal/load)
  if(power===0)return 0
  const h=Math.max(0,height-nozzle)/Math.sqrt(power)
  return 100*power*Math.exp(-h/17.8)*smooth(apparentOnset,17,h)
}

export const plumeRadius=(range:number)=>Math.hypot(1.57,.376*range)
export function sourceAt(exit:Point,axis:Point,thrust:number,seconds:number,bed:Bed=ground){
  const cosine=-axis.y
  if(cosine<=.1||thrust<=0)return
  let x=exit.x,z=exit.z,range=0
  // Intersect the actual tilted nozzle axis with the same ground used by
  // the feet. This also follows a manual hover over a different crater.
  for(let j=0;j<5;j++){
    range=Math.max(.01,(exit.y-bed(x,z))/cosine)
    x=exit.x+axis.x*range
    z=exit.z+axis.z*range
  }
  const y=bed(x,z)
  const radius=plumeRadius(range)
  const dx=(bed(x+radius,z)-bed(x-radius,z))/(2*radius)
  const dz=(bed(x,z+radius)-bed(x,z-radius))/(2*radius)
  const incidence=clamp((cosine+axis.x*dx+axis.z*dz)/Math.hypot(1,dx,dz))
  const normal=incidence*thrust
  const mass=erosionRate(range,normal)
  if(mass<.00001)return
  const speeds=transport(range,normal,mass)
  if(!speeds)return
  return {x,y,z,dx,dz,angleX:axis.x,angleZ:axis.z,seconds,
    radius,height:range,mass,normal,speeds,off:0}
}

// Both airborne optical depths and cumulative deposits use these same
// fractions and radial speeds, including during a throttled hover.
export function transport(range:number,normal:number,mass:number){
  // The cut-off edge in figure 5 is about 10 mm at 7 m stand-off.
  // Taper each finite sieve interval through that edge. The bulk rate
  // above was inferred from transported mass, so reweight lifted grains.
  const largest=10000*Math.pow(7*Math.sqrt(normal/load)/range,3.53)
  const available=(diameter:number)=>smooth(.72*diameter,1.32*diameter,largest)
  const launched=bins.reduce((sum,[d,f])=>sum+f*available(d),0)
  if(launched<.0001)return
  return bins.map(([diameter,weight])=>{
    const fraction=weight*available(diameter)/launched
    const v=grainSpeed(range,diameter,normal/load)
    // Projected area per unit mass for resolved, opaque grains. The
    // forward diffraction lobe is omitted for the extended illumination.
    const area=1.5e6/(solidDensity*diameter)
    const factor=mass*fraction*area/(TAU*v)
    return {v,factor,fraction}
  })
}
export type Source=NonNullable<ReturnType<typeof sourceAt>>

// Annular source. CDF gives zero release density on the stagnation axis
// and conserves total mass when integrated over the radial bed.
export function cumulative(r:number){
  const p=1-Math.exp(-r*r)
  return p*p
}
const shells=32
const width=3/shells
const ring=Array.from({length:shells},(_,i)=>{
  const start=i*width,end=start+width
  // Lane & Metzger fig. 6 supplies the shape of the speed fall-off,
  // not a second independent loss of momentum. Map equal released mass
  // to equal CFD area over [0.9,8] m, then normalise its weighted mean.
  const before=cumulative(start),after=cumulative(end)
  const r=Math.sqrt(.9**2+(8**2-.9**2)*.5*(before+after))
  const speed=.08+.92*Math.exp((.9-r)/1.06)
  return {start,end,weight:after-before,speed}
})
const meanSpeed=ring.reduce((sum,s)=>sum+s.weight*s.speed,0)/cumulative(3)
for(const s of ring)s.speed/=meanSpeed
export const annuli:ReadonlyArray<Readonly<typeof ring[number]>>=ring
export const energyFactor=ring.reduce((sum,s)=>sum+s.weight*s.speed**2,0)/cumulative(3)
export function radialColumn(q:Source,r:number){
  if(r<=0||r>=erosionRadius)return {tau:0,y:0,upper:0,age:0}
  let sum=0,y=0,y2=0,age=0
  const b=r/q.radius
  const partial=cumulative(b)
  for(let i=0;i<shells;i++){
    const {start,end,weight,speed}=ring[i]
    if(start>=b)break
    const fraction=end<=b?weight:partial-cumulative(start)
    const dr=Math.min(end,b)-start
    const travel=r-(start+.5*dr)*q.radius
    const ceiling=travel*slope
    for(const {v:mean,factor} of q.speeds){
      if(factor===0)continue
      const v=mean*speed
      const dt=travel/v
      // Once the valve closes a moving clear centre opens, first in the
      // fine grains. Integrate over the finite release annulus width.
      const tail=q.off===0?1:clamp(.5+(travel-v*q.off)/(dr*q.radius))
      const top=ceiling-.5*MOON_G*dt*dt
      if(top<=0||tail===0)continue
      const weight=factor*fraction*tail*top/(ceiling*speed)
      const centre=top*.5
      sum+=weight
      y+=weight*centre
      y2+=weight*centre*centre
      age+=weight*dt
    }
  }
  if(sum===0)return {tau:0,y:0,upper:0,age:0}
  // Approximate the mixture with two compact parabolas, each starting
  // exactly at the bed. A single broad symmetric kernel loses part of
  // the population below ground. Heights a and b bracket the weighted
  // mean m. Match the variance of release heights by (m-a)(b-m) = V.
  // With a=m/2, b=m+2V/m. Bound b by the ballistic cone at this radius.
  const m=y/sum,variance=Math.max(0,y2/sum-m*m)
  const upper=Math.min(r*slope*.5,m+2*variance/m)
  return {tau:sum/r*smooth(erosionRadius,erosionRadius*.72,r),y:m,upper,age:age/sum}
}
