// node --import tsx scripts/audit-erosion.mjs
// Independent of view matrices, display rate and random seeds. Integrated
// source mass is excavation throughput, not permanently exported mass.
import {readFileSync} from 'node:fs'
import {performance} from 'node:perf_hooks'
import {Mission} from '../src/flight/mission.ts'
import {DEG,G0} from '../src/flight/math.ts'
import {MOON} from '../src/flight/dynamics.ts'
import {lunarHeight} from '../src/flight/lunar.ts'
import {DPS,landingYaw} from '../src/flight/eagle.ts'
import {erosionColumns,erosionRadius,sourceAt,radialColumn,dustAngle,cumulative,energyFactor} from '../src/flight/erosion.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {bins,solidDensity} from '../src/flight/regolith.ts'
import {M,V,X,Y,Z} from '../src/gpu/geometry.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const round=n=>+n.toFixed(5)
const heights=[40,36,33,30.48,24.4,19.2,15.2,12.192,9.45,5.49,3.048,1.83,1,.5,.05]
const site=Mission.start('final','easy')
const s=site.s,d=s.descent,e=s.telemetry
if(s.hold)site.act()
let mass=0,impulse=0,effective=0,peakImpulse=0,peakEnergy=0,first=0,jetMoment=0,jetEnergy=0
let last
const samples=[],density=[]
const dt=1/60
function nozzle(){
  const x=d.x,z=d.z,y=lunarHeight(s)-(x*x+z*z)/(2*s.orbit.r)
  const craft=M(x,y,z).multiply(Z(-x/MOON.radius)).multiply(X(z/MOON.radius))
    .multiply(Z(d.tilt*DEG)).multiply(X(d.roll*DEG)).multiply(Y(landingYaw))
  return sourceAt(V(0,.383,0).applyMatrix4(craft),V(0,-1,0).transformDirection(craft),e.thrust,s.age)
}
function values(q){
  let mean=0,v2=0
  for(const {v,fraction} of q.speeds){
    const u=v/Math.cos(dustAngle)
    mean+=u*fraction
    v2+=u*u*fraction*energyFactor
  }
  const thrust=q.mass*mean,power=.5*q.mass*v2
  return {mean,thrust,power}
}
// Inspect each grain interval separately. Divide its unmodulated
// geometric optical depth by the projected area per sphere. This gives
// numbers per square metre before truncating at terrain or view depth.
// Report the peak value of the combined parabolic density in z.
function concentration(q,r,h){
  const profile=radialColumn(q,r)
  let sum=0,n=0,m=0,fines=0
  for(let j=0;j<bins.length;j++){
    const speeds=q.speeds.map((s,k)=>k===j?s:{...s,factor:0})
    const {tau}=radialColumn({...q,speeds},r)
    const d=bins[j][0]*1e-6
    const count=tau/(Math.PI*d*d/4)
    sum+=tau
    n+=count
    m+=count*solidDensity*Math.PI*d**3/6
    if(j<=1)fines+=tau
  }
  if(Math.abs(sum-profile.tau)>1e-9)throw Error('Column quadrature did not close')
  const lower=.5*profile.y,upper=profile.upper,w=lower/(upper-lower)
  const z0=((1-w)/lower**2+w/upper**2)/((1-w)/lower**3+w/upper**3)
  const shape=(z,c)=>.75*Math.max(0,1-(z/c-1)**2)/c
  const density=z=>(1-w)*shape(z,lower)+w*shape(z,upper)
  const peak=Math.max(density(z0),density(upper))
  return {h,r,topMM:round(upper*2000),gPerM2:round(m*1000),kgPerM3:round(m*peak),
    particlePerM3:(n*peak).toExponential(3),ppm:round(m*peak*1e6/solidDensity),fineOptical:round(fines/sum)}
}
for(let j=0;s.phase==='final'&&j<600*60&&!s.failure;j++){
  const q=nozzle()
  if(q){
    first||=s.time
    last=q
    const {thrust,power}=values(q)
    const jet=.5*e.flow*(G0*DPS.isp)**2
    mass+=q.mass*dt
    impulse+=thrust*dt;jetMoment+=e.thrust*dt
    effective+=power*dt;jetEnergy+=jet*dt
    peakImpulse=Math.max(peakImpulse,thrust/e.thrust)
    peakEnergy=Math.max(peakEnergy,power/jet)
  }
  if(d.h<heights[0]){
    const h=heights.shift()
    let max=0,r=0,y=0,age=0
    if(q)for(let i=0;i<erosionColumns;i++){
      const x=(i+.5)*erosionRadius/erosionColumns
      const v=radialColumn(q,x)
      if(v.tau>max){max=v.tau;r=x;y=v.y;age=v.age}
    }
    if(q&&r>0)density.push(concentration(q,r,h))
    samples.push({h,GET:round(s.time),sink:round(-s.orbit.u),T:round(e.thrust),H:round(q?.height??0),kgps:round(q?.mass??0),
      U:round(q?values(q).mean:0),tau:round(max),rho:round(r),cm:round(y*100),ms:round(age*1000)})
  }
  site.step(dt)
}
if(s.failure||s.phase!=='landed'||!last)throw Error(s.failure||s.phase)
console.table(samples)
console.table(density)
console.log({first:round(first),touchdown:round(s.time),duration:round(s.time-first),mass:round(mass),resolved:round(cumulative(3)),
  scalarImpulse:round(impulse/jetMoment),peakImpulse:round(peakImpulse),kinetic:round(effective/jetEnergy),peakEnergy:round(peakEnergy)})
const transit=[]
for(const off of [0,.025,.05,.1,.2,.4,.8,1,2,2.4]){
  let weight=0,max=0,r=0
  for(let i=0;i<erosionColumns;i++){
    const x=(i+.5)*erosionRadius/erosionColumns
    const {tau}=radialColumn({...last,off},x)
    if(tau>max){max=tau;r=x}
    weight+=tau*x*2*Math.PI*erosionRadius/erosionColumns
  }
  transit.push({off,tau:round(max),r:round(r),area:round(weight)})
}
console.table(transit)
const t=performance.now()
let sum=0
for(let j=0;j<200;j++)for(let i=0;i<erosionColumns;i++){
  sum+=radialColumn(last,(i+.5)*erosionRadius/erosionColumns).tau
}
console.log({msPerProfile:round((performance.now()-t)/200),checksum:round(sum)})

// Lane & Metzger (2015) table 2 and equation 11 for Apollo 12. The
// listed increments and the paper's text disagree. Simpson integration
// is exact here since r² * flux is cubic between adjacent observations.
const observed=[
  // time s, source radius m, flux kg/(m² s), published increment kg
  [0,5,1.26,644.426],[-6.5,7,.395,462.347],[-14.1,12,.133,373.456],
  [-20.3,17,.0542,403.772],[-28.5,20,.0392,167.545],[-31.9,28,.0282,208.245],
  [-34.9,25,.014,101.815],[-38.6,43.5,.00521,96.013],[-41.7,54,.0026,90.4892],
  [-45.5,54,.00165,78.4725],[-50.7,68,.000734,55.4542]
]
let integrated=0
const rate=(r,flux)=>Math.PI*r*r*flux
for(let i=1;i<observed.length;i++){
  const [a,r,m]=observed[i-1],[b,s,n]=observed[i]
  integrated+=(a-b)*(rate(r,m)+4*rate(.5*(r+s),.5*(m+n))+rate(s,n))/6
}
console.log({apollo12:{paper:2594,fromRadiusAndFlux:round(integrated),
  tableIncrements:round(observed.reduce((sum,p)=>sum+p[3],0))}})

